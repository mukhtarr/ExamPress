export type QuestionType = 'MCQ' | 'Short Answer' | 'Long Answer' | 'Numerical';

export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  difficulty: Difficulty;
  topic: string;
  marks: number;
  options?: string[];
  correctAnswer?: string;
  solutionNotes?: string;
}

export interface SectionRule {
  id: string;
  title: string;
  instructions: string;
  questionCount: number;
  marksPerQuestion: number;
  questionType: QuestionType | 'Any';
  difficulty: Difficulty | 'Mixed';
  topic: string | 'All';
  enableInternalChoice: boolean;
}

export interface PaperTemplate {
  institutionName: string;
  departmentName: string;
  examTitle: string;
  courseCode: string;
  courseTitle: string;
  duration: string;
  examDate: string;
  headerNote: string;
  showStudentFields: boolean;
  instructions: string[];
  sections: SectionRule[];
}

export type SetNamingStyle = 'alphabet' | 'numeric' | 'custom';

export interface SetGenerationConfig {
  numberOfSets: number;
  namingStyle: SetNamingStyle;
  customPrefix: string;
  avoidOverlap: boolean;
  shuffleQuestions: boolean;
  shuffleMcqOptions: boolean;
  includeAnswerKey: boolean;
}

export interface AlternativeQuestion {
  sourceQuestionId: string;
  text: string;
  type: QuestionType;
  difficulty: Difficulty;
  topic: string;
  marks: number;
  options?: string[];
  correctAnswer?: string;
  solutionNotes?: string;
}

export interface GeneratedQuestionItem {
  instanceId: string;
  sourceQuestionId: string;
  questionNumberLabel: string;
  text: string;
  type: QuestionType;
  difficulty: Difficulty;
  topic: string;
  marks: number;
  options?: string[];
  correctAnswer?: string;
  solutionNotes?: string;
  alternativeQuestion?: AlternativeQuestion;
}

export interface GeneratedSection {
  id: string;
  title: string;
  instructions: string;
  items: GeneratedQuestionItem[];
}

export interface GeneratedPaperSet {
  id: string;
  setCode: string;
  setLabel: string;
  templateSnapshot: PaperTemplate;
  sections: GeneratedSection[];
  generatedAt: string;
  seed: number;
}

export type AppStep = 'bank' | 'template' | 'generate' | 'editor';

export interface SectionFeasibility {
  sectionId: string;
  sectionTitle: string;
  availableCount: number;
  requiredPerSet: number;
  requiredWithChoices: number;
  requiredForDisjointSets: number;
  status: 'ok' | 'overlap' | 'insufficient';
  message: string;
}
