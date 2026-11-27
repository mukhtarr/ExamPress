import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FolderArchive,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import {
  GeneratedPaperSet,
  GeneratedQuestionItem,
  PaperTemplate,
  Question,
} from '../types/exam';
import { getTotalPaperMarks } from '../utils/generator';
import {
  exportAllSetsAsZip,
  exportSetToDocx,
  exportSetToPdf,
} from '../utils/exporters';

interface PaperEditorExportViewProps {
  sets: GeneratedPaperSet[];
  bank: Question[];
  includeAnswerKey: boolean;
  onToggleAnswerKey: (next: boolean) => void;
  onUpdateSets: (next: GeneratedPaperSet[]) => void;
  onRegenerateAll: () => void;
  onGoToGenerator: () => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

type ViewMode = 'split' | 'edit' | 'preview';

interface SwapTarget {
  sectionIndex: number;
  itemIndex: number;
  isAlternative: boolean;
}

function renumberPaperSet(setObj: GeneratedPaperSet): GeneratedPaperSet {
  let num = 1;
  const nextSections = setObj.sections.map((sec) => ({
    ...sec,
    items: sec.items.map((item) => {
      const updated = { ...item, questionNumberLabel: `Q${num}` };
      num++;
      return updated;
    }),
  }));
  return { ...setObj, sections: nextSections };
}

export const PaperEditorExportView: React.FC<PaperEditorExportViewProps> = ({
  sets,
  bank,
  includeAnswerKey,
  onToggleAnswerKey,
  onUpdateSets,
  onRegenerateAll,
  onGoToGenerator,
  onNotify,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [headerExpanded, setHeaderExpanded] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Swap Question Modal state
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const [swapSearch, setSwapSearch] = useState('');
  const [swapFilterUnused, setSwapFilterUnused] = useState(true);

  const safeIndex = Math.min(activeIndex, Math.max(0, sets.length - 1));
  const activeSet = sets[safeIndex];

  const usedIdsInActiveSet = useMemo(() => {
    const used = new Set<string>();
    if (!activeSet) return used;
    activeSet.sections.forEach((sec) => {
      sec.items.forEach((item) => {
        used.add(item.sourceQuestionId);
        if (item.alternativeQuestion) {
          used.add(item.alternativeQuestion.sourceQuestionId);
        }
      });
    });
    return used;
  }, [activeSet]);

  const swapCandidates = useMemo(() => {
    const qLower = swapSearch.trim().toLowerCase();
    return bank.filter((q) => {
      if (swapFilterUnused && usedIdsInActiveSet.has(q.id)) return false;
      if (
        qLower &&
        !q.text.toLowerCase().includes(qLower) &&
        !q.topic.toLowerCase().includes(qLower) &&
        !q.type.toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [bank, swapSearch, swapFilterUnused, usedIdsInActiveSet]);

  if (!activeSet) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-20 text-center">
        <h2 className="text-lg font-semibold text-slate-900">No Question Paper Sets Generated Yet</h2>
        <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
          Configure the number of sets in the generator step to assemble your editable question papers.
        </p>
        <button
          type="button"
          onClick={onGoToGenerator}
          className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Go to Set Generator
        </button>
      </div>
    );
  }

  const totalMarks = getTotalPaperMarks(activeSet);

  const updateActiveSet = (updater: (prev: GeneratedPaperSet) => GeneratedPaperSet) => {
    const next = sets.map((s, idx) => (idx === safeIndex ? renumberPaperSet(updater(s)) : s));
    onUpdateSets(next);
  };

  const updateTemplateField = <K extends keyof PaperTemplate>(
    field: K,
    value: PaperTemplate[K]
  ) => {
    updateActiveSet((prev) => ({
      ...prev,
      templateSnapshot: {
        ...prev.templateSnapshot,
        [field]: value,
      },
    }));
  };

  const applyHeaderToAllSets = () => {
    const tpl = activeSet.templateSnapshot;
    const next = sets.map((s) => ({
      ...s,
      templateSnapshot: {
        ...s.templateSnapshot,
        institutionName: tpl.institutionName,
        departmentName: tpl.departmentName,
        examTitle: tpl.examTitle,
        courseCode: tpl.courseCode,
        courseTitle: tpl.courseTitle,
        duration: tpl.duration,
        examDate: tpl.examDate,
        showStudentFields: tpl.showStudentFields,
        instructions: [...tpl.instructions],
      },
    }));
    onUpdateSets(next);
    onNotify(`Applied header and instructions to all ${sets.length} sets.`);
  };

  const updateSectionField = (
    secIdx: number,
    patch: Partial<{ title: string; instructions: string }>
  ) => {
    updateActiveSet((prev) => ({
      ...prev,
      sections: prev.sections.map((sec, idx) => (idx === secIdx ? { ...sec, ...patch } : sec)),
    }));
  };

  const updateItem = (
    secIdx: number,
    itemIdx: number,
    patch: Partial<GeneratedQuestionItem>
  ) => {
    updateActiveSet((prev) => ({
      ...prev,
      sections: prev.sections.map((sec, sIdx) =>
        sIdx === secIdx
          ? {
              ...sec,
              items: sec.items.map((it, iIdx) => (iIdx === itemIdx ? { ...it, ...patch } : it)),
            }
          : sec
      ),
    }));
  };

  const moveItem = (secIdx: number, itemIdx: number, delta: -1 | 1) => {
    updateActiveSet((prev) => {
      const sec = prev.sections[secIdx];
      const target = itemIdx + delta;
      if (!sec || target < 0 || target >= sec.items.length) return prev;
      const items = [...sec.items];
      [items[itemIdx], items[target]] = [items[target], items[itemIdx]];
      return {
        ...prev,
        sections: prev.sections.map((s, idx) => (idx === secIdx ? { ...s, items } : s)),
      };
    });
  };

  const deleteItem = (secIdx: number, itemIdx: number) => {
    updateActiveSet((prev) => ({
      ...prev,
      sections: prev.sections.map((s, idx) =>
        idx === secIdx
          ? { ...s, items: s.items.filter((_, i) => i !== itemIdx) }
          : s
      ),
    }));
    onNotify('Question removed from this set.');
  };

  const addCustomQuestionToSection = (secIdx: number) => {
    updateActiveSet((prev) => {
      const sec = prev.sections[secIdx];
      const defaultMarks = sec.items[0]?.marks || 5;
      const newItem: GeneratedQuestionItem = {
        instanceId: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceQuestionId: `custom-${Date.now()}`,
        questionNumberLabel: 'Q',
        text: 'Enter custom question prompt here...',
        type: sec.items[0]?.type || 'Short Answer',
        difficulty: 'Medium',
        topic: 'Custom',
        marks: defaultMarks,
        options:
          sec.items[0]?.type === 'MCQ'
            ? ['Option A', 'Option B', 'Option C', 'Option D']
            : undefined,
        correctAnswer: '',
      };
      return {
        ...prev,
        sections: prev.sections.map((s, idx) =>
          idx === secIdx ? { ...s, items: [...s.items, newItem] } : s
        ),
      };
    });
    onNotify('Added custom question to section.');
  };

  const toggleAlternativeChoice = (secIdx: number, itemIdx: number) => {
    const current = activeSet.sections[secIdx]?.items[itemIdx];
    if (!current) return;
    if (current.alternativeQuestion) {
      updateItem(secIdx, itemIdx, { alternativeQuestion: undefined });
      onNotify('Removed internal OR alternative.');
    } else {
      updateItem(secIdx, itemIdx, {
        alternativeQuestion: {
          sourceQuestionId: `alt-${Date.now()}`,
          text: 'Alternative question prompt (or click Swap to pick from Question Bank)...',
          type: current.type,
          difficulty: current.difficulty,
          topic: current.topic,
          marks: current.marks,
          options: current.options ? [...current.options] : undefined,
          correctAnswer: '',
        },
      });
    }
  };

  const handleConfirmSwap = (candidate: Question) => {
    if (!swapTarget) return;
    const { sectionIndex, itemIndex, isAlternative } = swapTarget;
    const currentItem = activeSet.sections[sectionIndex]?.items[itemIndex];
    if (!currentItem) return;

    if (isAlternative) {
      updateItem(sectionIndex, itemIndex, {
        alternativeQuestion: {
          sourceQuestionId: candidate.id,
          text: candidate.text,
          type: candidate.type,
          difficulty: candidate.difficulty,
          topic: candidate.topic,
          marks: currentItem.marks,
          options: candidate.options ? [...candidate.options] : undefined,
          correctAnswer: candidate.correctAnswer,
          solutionNotes: candidate.solutionNotes,
        },
      });
    } else {
      updateItem(sectionIndex, itemIndex, {
        sourceQuestionId: candidate.id,
        text: candidate.text,
        type: candidate.type,
        difficulty: candidate.difficulty,
        topic: candidate.topic,
        options: candidate.options ? [...candidate.options] : undefined,
        correctAnswer: candidate.correctAnswer,
        solutionNotes: candidate.solutionNotes,
      });
    }
    setSwapTarget(null);
    onNotify(`Swapped question in ${activeSet.setLabel}.`);
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    try {
      exportSetToPdf(activeSet, includeAnswerKey);
      onNotify(`Downloaded ${activeSet.setLabel} as PDF.`);
    } catch {
      onNotify('Failed to generate PDF file.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadDocx = async () => {
    setIsExporting(true);
    try {
      await exportSetToDocx(activeSet, includeAnswerKey);
      onNotify(`Downloaded ${activeSet.setLabel} as DOCX.`);
    } catch {
      onNotify('Failed to generate DOCX file.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadAllZip = async (format: 'pdf' | 'docx') => {
    setIsExporting(true);
    try {
      await exportAllSetsAsZip(sets, format, includeAnswerKey);
      onNotify(`Downloaded all ${sets.length} sets as ${format.toUpperCase()} archive.`);
    } catch {
      onNotify(`Failed to export ${format.toUpperCase()} bundle.`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Set Switcher Bar (hidden on print) */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Set Switcher Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1">Active Set:</span>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {sets.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    idx === safeIndex
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s.setLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRegenerateAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
              title="Reshuffle and regenerate all sets"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Reshuffle Sets
            </button>
          </div>

          {/* View Mode & Answer Key Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={includeAnswerKey}
                onChange={(e) => onToggleAnswerKey(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              Include Answer Key
            </label>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'split', label: 'Split View' },
                  { id: 'edit', label: 'Edit Only' },
                  { id: 'preview', label: 'Paper Preview' },
                ] as { id: ViewMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === m.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Export Actions Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
          <div className="text-xs text-slate-600 tabular-nums">
            Editing <span className="font-semibold text-slate-900">{activeSet.setLabel}</span> ·{' '}
            {activeSet.sections.reduce((a, s) => a + s.items.length, 0)} Questions ·{' '}
            <span className="font-semibold text-slate-900">{totalMarks} Total Marks</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" />
              Print Sheet
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF ({activeSet.setCode})
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadDocx}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Download DOCX ({activeSet.setCode})
            </button>

            {sets.length > 1 && (
              <>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleDownloadAllZip('pdf')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FolderArchive className="h-3.5 w-3.5 text-slate-500" />
                  All Sets PDF (.zip)
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => handleDownloadAllZip('docx')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FolderArchive className="h-3.5 w-3.5 text-slate-500" />
                  All Sets DOCX (.zip)
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Split / Single Editor + Paper Sheet */}
      <div
        className={`grid grid-cols-1 gap-6 items-start ${
          viewMode === 'split' ? 'xl:grid-cols-12' : ''
        }`}
      >
        {/* LEFT PANE: Pre-Export Editor */}
        {viewMode !== 'preview' && (
          <div
            className={`no-print space-y-4 ${
              viewMode === 'split' ? 'xl:col-span-6' : 'max-w-4xl mx-auto w-full'
            }`}
          >
            {/* Collapsible Header & Instructions Override */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setHeaderExpanded((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-slate-50 transition-colors"
              >
                <div>
                  <span className="text-sm font-semibold text-slate-900">
                    Edit Paper Header & Instructions ({activeSet.setLabel})
                  </span>
                  <span className="block text-xs text-slate-500">
                    {activeSet.templateSnapshot.courseCode} · {activeSet.templateSnapshot.examTitle}
                  </span>
                </div>
                {headerExpanded ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>

              {headerExpanded && (
                <div className="border-t border-slate-200 p-5 space-y-3 bg-slate-50/40">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Institution
                      </label>
                      <input
                        type="text"
                        value={activeSet.templateSnapshot.institutionName}
                        onChange={(e) => updateTemplateField('institutionName', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Department
                      </label>
                      <input
                        type="text"
                        value={activeSet.templateSnapshot.departmentName}
                        onChange={(e) => updateTemplateField('departmentName', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Exam Title
                      </label>
                      <input
                        type="text"
                        value={activeSet.templateSnapshot.examTitle}
                        onChange={(e) => updateTemplateField('examTitle', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Course Code & Title
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={activeSet.templateSnapshot.courseCode}
                          onChange={(e) => updateTemplateField('courseCode', e.target.value)}
                          className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={activeSet.templateSnapshot.courseTitle}
                          onChange={(e) => updateTemplateField('courseTitle', e.target.value)}
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Time Allowed
                      </label>
                      <input
                        type="text"
                        value={activeSet.templateSnapshot.duration}
                        onChange={(e) => updateTemplateField('duration', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Set Label
                      </label>
                      <input
                        type="text"
                        value={activeSet.setLabel}
                        onChange={(e) =>
                          updateActiveSet((prev) => ({ ...prev, setLabel: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  {sets.length > 1 && (
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={applyHeaderToAllSets}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Apply Header Metadata to All {sets.length} Sets
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sections & Inline Question Editor */}
            {activeSet.sections.map((sec, secIdx) => (
              <div
                key={sec.id}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateSectionField(secIdx, { title: e.target.value })}
                      className="flex-1 bg-transparent text-sm font-semibold text-slate-900 focus:outline-none focus:underline"
                    />
                    <button
                      type="button"
                      onClick={() => addCustomQuestionToSection(secIdx)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Question
                    </button>
                  </div>
                  <input
                    type="text"
                    value={sec.instructions}
                    onChange={(e) => updateSectionField(secIdx, { instructions: e.target.value })}
                    placeholder="Section instructions..."
                    className="w-full bg-transparent text-xs text-slate-600 focus:outline-none focus:underline"
                  />
                </div>

                <div className="divide-y divide-slate-200">
                  {sec.items.map((item, itemIdx) => (
                    <div key={item.instanceId} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            {item.questionNumberLabel}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">{item.type}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">{item.topic}</span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600">{item.difficulty}</span>
                        </div>

                        <div className="flex items-center gap-1">
                          <label className="inline-flex items-center gap-1 text-xs text-slate-600 mr-2">
                            Marks:
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={item.marks}
                              onChange={(e) =>
                                updateItem(secIdx, itemIdx, {
                                  marks: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums"
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              setSwapTarget({
                                sectionIndex: secIdx,
                                itemIndex: itemIdx,
                                isAlternative: false,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                            title="Replace with another question from bank"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Swap
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleAlternativeChoice(secIdx, itemIdx)}
                            className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                            title="Toggle internal OR choice"
                          >
                            {item.alternativeQuestion ? 'Remove OR' : '+ OR Choice'}
                          </button>

                          <button
                            type="button"
                            disabled={itemIdx === 0}
                            onClick={() => moveItem(secIdx, itemIdx, -1)}
                            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={itemIdx === sec.items.length - 1}
                            onClick={() => moveItem(secIdx, itemIdx, 1)}
                            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteItem(secIdx, itemIdx)}
                            className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            title="Delete question"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={item.text.length > 140 ? 3 : 2}
                        value={item.text}
                        onChange={(e) => updateItem(secIdx, itemIdx, { text: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />

                      {/* Editable MCQ options */}
                      {item.options && item.options.length > 0 && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {item.options.map((opt, optIdx) => {
                            const isCorrect =
                              item.correctAnswer &&
                              opt.trim().toLowerCase() === item.correctAnswer.trim().toLowerCase();
                            return (
                              <div key={optIdx} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`ans-${item.instanceId}`}
                                  checked={Boolean(isCorrect)}
                                  onChange={() =>
                                    updateItem(secIdx, itemIdx, { correctAnswer: opt })
                                  }
                                  aria-label={`Set option ${String.fromCharCode(97 + optIdx)} as answer`}
                                />
                                <span className="font-mono text-xs text-slate-500">
                                  ({String.fromCharCode(97 + optIdx)})
                                </span>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const nextOpts = [...(item.options || [])];
                                    const prevVal = nextOpts[optIdx];
                                    nextOpts[optIdx] = e.target.value;
                                    const nextAns =
                                      item.correctAnswer === prevVal
                                        ? e.target.value
                                        : item.correctAnswer;
                                    updateItem(secIdx, itemIdx, {
                                      options: nextOpts,
                                      correctAnswer: nextAns,
                                    });
                                  }}
                                  className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Editable Alternative "OR" Question */}
                      {item.alternativeQuestion && (
                        <div className="mt-3 pt-3 border-t border-dashed border-slate-300 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700">
                              {item.questionNumberLabel} (b) — Internal OR Alternative
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSwapTarget({
                                  sectionIndex: secIdx,
                                  itemIndex: itemIdx,
                                  isAlternative: true,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Swap Alternative
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={item.alternativeQuestion.text}
                            onChange={(e) =>
                              updateItem(secIdx, itemIdx, {
                                alternativeQuestion: {
                                  ...item.alternativeQuestion!,
                                  text: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      )}

                      {/* Editable Answer Key / Notes */}
                      {includeAnswerKey && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                            Key:
                          </span>
                          <input
                            type="text"
                            value={item.correctAnswer || ''}
                            onChange={(e) =>
                              updateItem(secIdx, itemIdx, { correctAnswer: e.target.value })
                            }
                            placeholder="Answer key / rubric summary..."
                            className="flex-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* RIGHT PANE: Authentic A4 Paper Sheet Preview */}
        {viewMode !== 'edit' && (
          <div
            className={`${
              viewMode === 'split' ? 'xl:col-span-6 xl:sticky xl:top-6' : 'max-w-[820px] mx-auto w-full'
            }`}
          >
            <div className="print-sheet rounded-xl border border-slate-300 bg-white shadow-sm p-8 sm:p-11 font-serif text-slate-950">
              {/* Paper Header */}
              <div className="text-center space-y-1">
                <h2 className="text-base sm:text-lg font-bold tracking-wide uppercase">
                  {activeSet.templateSnapshot.institutionName}
                </h2>
                {activeSet.templateSnapshot.departmentName && (
                  <p className="text-sm text-slate-700">
                    {activeSet.templateSnapshot.departmentName}
                  </p>
                )}
                <p className="text-sm sm:text-base font-bold pt-0.5">
                  {activeSet.templateSnapshot.examTitle}
                </p>
                <p className="text-sm font-semibold text-slate-800">
                  {activeSet.templateSnapshot.courseCode
                    ? `${activeSet.templateSnapshot.courseCode} — `
                    : ''}
                  {activeSet.templateSnapshot.courseTitle}
                </p>
              </div>

              {/* Metadata Strip */}
              <div className="mt-4 grid grid-cols-3 border border-slate-400 px-3 py-2 font-sans text-xs">
                <div>
                  <span className="font-semibold">Time:</span>{' '}
                  {activeSet.templateSnapshot.duration || '—'}
                </div>
                <div className="text-center font-bold">
                  Paper Code: {activeSet.setLabel}
                </div>
                <div className="text-right font-bold tabular-nums">
                  Maximum Marks: {totalMarks}
                </div>
              </div>

              {/* Student Fields */}
              {activeSet.templateSnapshot.showStudentFields && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-4 font-sans text-xs text-slate-800">
                  <span>Roll No.: _______________________</span>
                  <span>Name: _____________________________</span>
                  {activeSet.templateSnapshot.examDate && (
                    <span>Date: {activeSet.templateSnapshot.examDate}</span>
                  )}
                </div>
              )}

              {/* General Instructions */}
              {activeSet.templateSnapshot.instructions.length > 0 && (
                <div className="mt-4 border-y border-slate-300 py-3 font-sans">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    General Instructions
                  </p>
                  <ol className="mt-1.5 list-decimal pl-5 space-y-0.5 text-xs text-slate-700 leading-relaxed">
                    {activeSet.templateSnapshot.instructions.map((inst, idx) => (
                      <li key={idx}>{inst}</li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Sections */}
              <div className="mt-6 space-y-6">
                {activeSet.sections.map((sec) => {
                  const secMarks = sec.items.reduce((sum, it) => sum + it.marks, 0);
                  return (
                    <div key={sec.id} className="space-y-3">
                      <div className="flex items-baseline justify-between border-b border-slate-800 pb-1">
                        <h3 className="text-sm sm:text-base font-bold text-slate-950">
                          {sec.title}
                        </h3>
                        <span className="font-sans text-xs font-bold text-slate-800 tabular-nums whitespace-nowrap ml-3">
                          [{secMarks} Marks]
                        </span>
                      </div>

                      {sec.instructions && (
                        <p className="text-xs italic text-slate-600">{sec.instructions}</p>
                      )}

                      <div className="space-y-4">
                        {sec.items.map((item) => (
                          <div key={item.instanceId} className="text-[13.5px] leading-relaxed">
                            {item.alternativeQuestion ? (
                              <div className="space-y-2.5">
                                <div className="flex items-baseline justify-between gap-4">
                                  <div className="flex-1">
                                    <span className="font-bold mr-1.5">
                                      {item.questionNumberLabel} (a)
                                    </span>
                                    <span>{item.text}</span>
                                  </div>
                                  <span className="font-sans text-xs font-bold tabular-nums shrink-0">
                                    [{item.marks}]
                                  </span>
                                </div>
                                {item.options && item.options.length > 0 && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 pl-8 text-[13px]">
                                    {item.options.map((opt, oIdx) => (
                                      <div key={oIdx}>
                                        ({String.fromCharCode(97 + oIdx)}) {opt}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="text-center font-sans text-[11px] font-bold tracking-widest text-slate-600">
                                  — OR —
                                </div>

                                <div className="flex items-baseline justify-between gap-4">
                                  <div className="flex-1">
                                    <span className="font-bold mr-1.5">
                                      {item.questionNumberLabel} (b)
                                    </span>
                                    <span>{item.alternativeQuestion.text}</span>
                                  </div>
                                  <span className="font-sans text-xs font-bold tabular-nums shrink-0">
                                    [{item.marks}]
                                  </span>
                                </div>
                                {item.alternativeQuestion.options &&
                                  item.alternativeQuestion.options.length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 pl-8 text-[13px]">
                                      {item.alternativeQuestion.options.map((opt, oIdx) => (
                                        <div key={oIdx}>
                                          ({String.fromCharCode(97 + oIdx)}) {opt}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                              </div>
                            ) : (
                              <div>
                                <div className="flex items-baseline justify-between gap-4">
                                  <div className="flex-1">
                                    <span className="font-bold mr-1.5">
                                      {item.questionNumberLabel}.
                                    </span>
                                    <span>{item.text}</span>
                                  </div>
                                  <span className="font-sans text-xs font-bold tabular-nums shrink-0">
                                    [{item.marks}]
                                  </span>
                                </div>
                                {item.options && item.options.length > 0 && (
                                  <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 pl-7 text-[13px]">
                                    {item.options.map((opt, oIdx) => (
                                      <div key={oIdx}>
                                        ({String.fromCharCode(97 + oIdx)}) {opt}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Answer Key Sheet Preview */}
              {includeAnswerKey && (
                <div className="print-page-break mt-10 border-t-2 border-dashed border-slate-300 pt-6 font-sans">
                  <h4 className="text-center text-xs font-bold uppercase tracking-wider text-slate-900">
                    Answer Key & Marking Scheme — {activeSet.setLabel}
                  </h4>
                  <div className="mt-4 space-y-4">
                    {activeSet.sections.map((sec) => (
                      <div key={sec.id} className="space-y-1.5">
                        <p className="text-xs font-semibold text-slate-800">{sec.title}</p>
                        <div className="space-y-1 pl-2 text-xs text-slate-700">
                          {sec.items.map((item) => (
                            <div key={item.instanceId} className="space-y-0.5">
                              <p>
                                <span className="font-mono font-semibold text-slate-900">
                                  {item.questionNumberLabel}
                                  {item.alternativeQuestion ? ' (a)' : ''}:
                                </span>{' '}
                                {item.correctAnswer || 'See marking rubric'}
                                {item.solutionNotes && (
                                  <span className="text-slate-500 italic">
                                    {' '}
                                    — {item.solutionNotes}
                                  </span>
                                )}
                              </p>
                              {item.alternativeQuestion && (
                                <p>
                                  <span className="font-mono font-semibold text-slate-900">
                                    {item.questionNumberLabel} (b):
                                  </span>{' '}
                                  {item.alternativeQuestion.correctAnswer || 'See marking rubric'}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Swap Question From Bank Modal */}
      {swapTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Swap Question from Question Bank
                </h2>
                <p className="text-xs text-slate-500">
                  Choose a replacement question for {activeSet.setLabel}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={swapSearch}
                  onChange={(e) => setSwapSearch(e.target.value)}
                  placeholder="Search bank by prompt, topic, or type..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={swapFilterUnused}
                  onChange={(e) => setSwapFilterUnused(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                Hide questions already in {activeSet.setLabel}
              </label>
            </div>

            <div className="overflow-y-auto divide-y divide-slate-200 flex-1">
              {swapCandidates.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  No matching questions found. Try unchecking the unused filter or clearing your search.
                </div>
              ) : (
                swapCandidates.map((cand) => (
                  <div
                    key={cand.id}
                    className="flex items-start justify-between gap-4 px-6 py-4 hover:bg-slate-50"
                  >
                    <div className="space-y-1 flex-1">
                      <p className="text-sm font-medium text-slate-900">{cand.text}</p>
                      <div className="text-xs text-slate-500">
                        <span>{cand.type}</span>
                        <span className="mx-1.5">·</span>
                        <span>{cand.topic}</span>
                        <span className="mx-1.5">·</span>
                        <span>{cand.difficulty}</span>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono">{cand.marks} Marks</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConfirmSwap(cand)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <Pencil className="h-3 w-3" />
                      Select
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
