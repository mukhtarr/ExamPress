import {
  GeneratedPaperSet,
  GeneratedQuestionItem,
  GeneratedSection,
  PaperTemplate,
  Question,
  SectionFeasibility,
  SectionRule,
  SetGenerationConfig,
} from '../types/exam';

function createSeededRandom(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getMatchingQuestions(bank: Question[], rule: SectionRule): Question[] {
  const matches = bank.filter((q) => {
    const typeOk = rule.questionType === 'Any' || q.type === rule.questionType;
    const diffOk = rule.difficulty === 'Mixed' || q.difficulty === rule.difficulty;
    const topicOk = rule.topic === 'All' || q.topic.toLowerCase() === rule.topic.toLowerCase();
    return typeOk && diffOk && topicOk;
  });

  // Prioritize questions whose marks match the section rule's marksPerQuestion
  const exactMarks = matches.filter((q) => q.marks === rule.marksPerQuestion);
  const otherMarks = matches.filter((q) => q.marks !== rule.marksPerQuestion);
  return [...exactMarks, ...otherMarks];
}

export function analyzeTemplateFeasibility(
  bank: Question[],
  template: PaperTemplate,
  numberOfSets: number
): SectionFeasibility[] {
  return template.sections.map((rule) => {
    const matches = getMatchingQuestions(bank, rule);
    const availableCount = matches.length;
    const requiredPerSet = rule.questionCount;
    const requiredWithChoices = rule.enableInternalChoice ? requiredPerSet * 2 : requiredPerSet;
    const requiredForDisjointSets = requiredWithChoices * Math.max(1, numberOfSets);

    let status: SectionFeasibility['status'] = 'ok';
    let message = `${availableCount} eligible questions available (${requiredForDisjointSets} needed for ${numberOfSets} zero-overlap sets).`;

    if (availableCount === 0 || availableCount < requiredPerSet) {
      status = 'insufficient';
      message = `Needs at least ${requiredPerSet} matching questions per set, but only ${availableCount} found in the bank.`;
    } else if (availableCount < requiredWithChoices) {
      status = 'overlap';
      message = `Internal "OR" choice needs ${requiredWithChoices} questions per set; ${availableCount} available so some slots may omit choices or reuse items.`;
    } else if (availableCount < requiredForDisjointSets) {
      status = 'overlap';
      message = `${availableCount} matching questions available; generating ${numberOfSets} sets (${requiredForDisjointSets} total slots) will reuse some questions across sets.`;
    }

    return {
      sectionId: rule.id,
      sectionTitle: rule.title,
      availableCount,
      requiredPerSet,
      requiredWithChoices,
      requiredForDisjointSets,
      status,
      message,
    };
  });
}

export function getSetCodeAndLabel(
  index: number,
  style: SetGenerationConfig['namingStyle'],
  customPrefix: string
): { setCode: string; setLabel: string } {
  if (style === 'alphabet') {
    const letter = index < 26 ? String.fromCharCode(65 + index) : `A${index - 25}`;
    return { setCode: letter, setLabel: `Set ${letter}` };
  }
  if (style === 'numeric') {
    const num = String(index + 1);
    return { setCode: num, setLabel: `Set ${num}` };
  }
  const prefix = customPrefix.trim() || 'Set';
  const letter = index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
  return { setCode: `${prefix}-${letter}`, setLabel: `${prefix} ${letter}` };
}

export function generatePaperSets(
  bank: Question[],
  template: PaperTemplate,
  config: SetGenerationConfig,
  seed: number = Date.now()
): GeneratedPaperSet[] {
  const count = Math.min(26, Math.max(1, Math.floor(config.numberOfSets) || 1));
  const sets: GeneratedPaperSet[] = [];
  const baseRng = createSeededRandom(seed);

  // Track used question IDs across sets per section to minimize overlap when avoidOverlap is enabled
  const sectionAssignments: Map<string, Question[][]> = new Map();

  for (const rule of template.sections) {
    const matching = getMatchingQuestions(bank, rule);
    const exactMarks = shuffleWithRng(
      matching.filter((q) => q.marks === rule.marksPerQuestion),
      baseRng
    );
    const fallbackMarks = shuffleWithRng(
      matching.filter((q) => q.marks !== rule.marksPerQuestion),
      baseRng
    );
    const pool = [...exactMarks, ...fallbackMarks];

    const slotsPerSet = rule.enableInternalChoice ? rule.questionCount * 2 : rule.questionCount;
    const perSetPools: Question[][] = Array.from({ length: count }, () => []);

    if (pool.length > 0) {
      if (config.avoidOverlap) {
        // First pass: deal distinct questions round-robin so every set gets unique questions before any reuse
        let cursor = 0;
        for (let slotIdx = 0; slotIdx < slotsPerSet; slotIdx++) {
          for (let s = 0; s < count; s++) {
            if (cursor < pool.length) {
              perSetPools[s].push(pool[cursor]);
              cursor++;
            }
          }
        }

        // Second pass: if pool was exhausted before filling all slots, refill each set avoiding duplicates inside the same set
        for (let s = 0; s < count; s++) {
          if (perSetPools[s].length < slotsPerSet) {
            const rotatedPool = shuffleWithRng(pool, baseRng);
            for (const candidate of rotatedPool) {
              if (perSetPools[s].length >= slotsPerSet) break;
              const alreadyInSet = perSetPools[s].some((q) => q.id === candidate.id);
              if (!alreadyInSet) {
                perSetPools[s].push(candidate);
              }
            }
          }
        }
      } else {
        // Independent random sampling per set
        for (let s = 0; s < count; s++) {
          const setPool = [
            ...shuffleWithRng(exactMarks, baseRng),
            ...shuffleWithRng(fallbackMarks, baseRng),
          ];
          perSetPools[s] = setPool.slice(0, slotsPerSet);
        }
      }
    }

    sectionAssignments.set(rule.id, perSetPools);
  }

  for (let s = 0; s < count; s++) {
    const setRng = createSeededRandom(seed + (s + 1) * 7919);
    const { setCode, setLabel } = getSetCodeAndLabel(s, config.namingStyle, config.customPrefix);
    let runningQuestionNumber = 1;

    const generatedSections: GeneratedSection[] = template.sections.map((rule) => {
      const assigned = [...(sectionAssignments.get(rule.id)?.[s] || [])];
      const ordered = config.shuffleQuestions ? shuffleWithRng(assigned, setRng) : assigned;
      const items: GeneratedQuestionItem[] = [];

      for (let i = 0; i < rule.questionCount; i++) {
        const primary = rule.enableInternalChoice ? ordered[i * 2] : ordered[i];
        const alt = rule.enableInternalChoice ? ordered[i * 2 + 1] : undefined;
        if (!primary) continue;

        const formatOptions = (q: Question) => {
          if (!q.options || q.options.length === 0) return undefined;
          return config.shuffleMcqOptions ? shuffleWithRng(q.options, setRng) : [...q.options];
        };

        items.push({
          instanceId: `inst-${s}-${rule.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          sourceQuestionId: primary.id,
          questionNumberLabel: `Q${runningQuestionNumber}`,
          text: primary.text,
          type: primary.type,
          difficulty: primary.difficulty,
          topic: primary.topic,
          marks: rule.marksPerQuestion,
          options: formatOptions(primary),
          correctAnswer: primary.correctAnswer,
          solutionNotes: primary.solutionNotes,
          alternativeQuestion: alt
            ? {
                sourceQuestionId: alt.id,
                text: alt.text,
                type: alt.type,
                difficulty: alt.difficulty,
                topic: alt.topic,
                marks: rule.marksPerQuestion,
                options: formatOptions(alt),
                correctAnswer: alt.correctAnswer,
                solutionNotes: alt.solutionNotes,
              }
            : undefined,
        });

        runningQuestionNumber++;
      }

      return {
        id: rule.id,
        title: rule.title,
        instructions: rule.instructions,
        items,
      };
    });

    sets.push({
      id: `set-${s}-${seed}`,
      setCode,
      setLabel,
      templateSnapshot: structuredClone(template),
      sections: generatedSections,
      generatedAt: new Date().toISOString(),
      seed,
    });
  }

  return sets;
}

export function getTotalPaperMarks(paperSet: GeneratedPaperSet): number {
  return paperSet.sections.reduce(
    (sum, sec) => sum + sec.items.reduce((secSum, item) => secSum + (item.marks || 0), 0),
    0
  );
}

export function getTemplateTotalMarks(template: PaperTemplate): number {
  return template.sections.reduce(
    (sum, sec) => sum + sec.questionCount * sec.marksPerQuestion,
    0
  );
}
