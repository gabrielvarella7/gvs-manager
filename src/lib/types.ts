export type Profile = {
  id: string;
  nome: string;
  identificacao: string;
  concurso: string;
  cargo: string;
  created_at: string;
  updated_at: string;
};

export type HistoricoEntry = {
  id: string;
  acertos: number;
  quantidade: number;
  percentual: number;
  created_at: string;
};

export type AssuntoNode = {
  id: string;
  nome: string;
  sort_order: number;
  u20: number | null;
  /** Soma das questões (`quantidade`) de todos os blocos do histórico. */
  total: number;
  recentes: HistoricoEntry[];
};

export type TopicoNode = {
  id: string;
  nome: string;
  sort_order: number;
  media: number | null;
  /** Soma dos totais de todos os assuntos do tópico. */
  total: number;
  /** true se elegível em volume e média U20 ≥ limiar de domínio. */
  dominado: boolean;
  assuntos: AssuntoNode[];
};

/** Domínio da matéria: fração de tópicos dominados (não substitui a média). */
export type DominioMateriaInfo = {
  percentual: number;
  dominados: number;
  totalTopicos: number;
};

export type MateriaNode = {
  id: string;
  nome: string;
  sort_order: number;
  media: number | null;
  /** Soma dos totais de todos os tópicos da matéria. */
  total: number;
  /** Camada de domínio (ao lado da média U20). */
  dominio: DominioMateriaInfo;
  topicos: TopicoNode[];
};

export type TreePayload = {
  profile: Profile;
  materias: MateriaNode[];
};

export const SEED_MATERIAS = [
  "Português",
  "RLM",
  "Informática",
  "CREMERJ",
  "Constitucional",
  "Direito Administrativo",
  "F Administração",
] as const;

/** Nomes antigos → atuais (continuidade de dados já importados). */
export const MATERIA_RENAMES: Record<string, string> = {
  "D Administrativo": "Direito Administrativo",
};
