import { DEMO_POSTERS } from '@/lib/demo-posters';
import { DEFAULT_SCORE_STEP } from '@/lib/scoring';
import type {
  AppStateSnapshot,
  DimensionConfig,
  DimensionScores,
  RankSlot,
  YearBoard,
} from '@/types/movie';
import type { MovieSearchResult } from '@/types/search';

export const DEFAULT_DIMENSIONS: DimensionConfig[] = [
  {
    key: 'script',
    label: '剧本',
    weight: 20,
    description: '纸面文本根基：世界观/故事设定、逻辑自洽、人物弧光、台词质量与核心冲突。',
  },
  {
    key: 'av',
    label: '视听',
    weight: 20,
    description: '工业与美学水准：摄影构图、美术服化道、声音设计、配乐与声画配合。',
  },
  {
    key: 'narrative',
    label: '叙事',
    weight: 15,
    description: '导演的影像讲故事能力：剪辑节奏、结构编排、视角调度、悬念与情绪推进。',
  },
  {
    key: 'acting',
    label: '表演',
    weight: 15,
    description: '演绎层次、群像化学反应与角色贴合度（动画/纪录片按配音与人物呈现计）。',
  },
  {
    key: 'theme',
    label: '主题',
    weight: 15,
    description: '立意深度、表达独特性、现实观照与自身创作意图是否真诚切中（不因题材宏大加分）。',
  },
  {
    key: 'completion',
    label: '完成度',
    weight: 15,
    description: '意图兑现度与整体统一性：是否虎头蛇尾、风格是否割裂、有无明显赶工硬伤。',
  },
];

export function cloneDefaultDimensions(): DimensionConfig[] {
  return DEFAULT_DIMENSIONS.map((d) => ({ ...d }));
}

export function createDefaultScores(base: number): DimensionScores {
  return {
    script: base,
    av: base,
    narrative: base,
    acting: base,
    theme: base,
    completion: base,
  };
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptySlots(prefix: string): RankSlot[] {
  return Array.from({ length: 10 }, (_, idx) => ({
    slotId: `${prefix}-slot-${String(idx + 1).padStart(2, '0')}`,
    movie: null,
  }));
}

export function createEmptyYearBoard(year: number): YearBoard {
  const now = new Date().toISOString();
  return {
    year,
    best: createEmptySlots(`${year}-best`),
    worst: createEmptySlots(`${year}-worst`),
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialSnapshot(): AppStateSnapshot {
  const year = 2026;
  const board = createEmptyYearBoard(year);

  board.best[0].movie = {
    id: 'demo-b1',
    source: 'demo',
    title: '黑暗骑士',
    originalTitle: 'The Dark Knight',
    year: '2008',
    director: '克里斯托弗·诺兰',
    genre: '犯罪 / 动作 / 惊悚',
    posterUrl: DEMO_POSTERS.knight,
    review:
      '诺兰几乎剥离了超英题材常见的轻飘与说教，以冷峻的城市罪案语法重构哥谭。双船困境与审讯室交锋把道德选择推到极限，汉斯·季默的低频弦乐与 IMAX 实拍调度始终紧咬节奏；略显遗憾的是高潮段落偶有台词直白点题，但整体声画密度与完成度依然罕见。',
    scores: {
      script: 9.0,
      av: 9.5,
      narrative: 9.5,
      acting: 9.5,
      theme: 9.0,
      completion: 9.5,
    },
  };

  board.best[1].movie = {
    id: 'demo-b2',
    source: 'demo',
    title: '挽救计划',
    originalTitle: 'Project Hail Mary',
    year: '2026',
    director: '菲尔·罗德 / 克里斯托弗·米勒',
    genre: '科幻 / 冒险',
    posterUrl: DEMO_POSTERS.hailmary,
    review:
      '剧本最扎实的地方在于不靠强行煽情推动情节，而是让每一次危机化解都严丝合缝地落在物理推演与试错细节上。失重摄影与飞船声场设计克制利落，双时间线剪辑前半程衔接紧凑；后段地球回忆略显常规，但收尾的抉择极具说服力。',
    scores: {
      script: 8.5,
      av: 9.0,
      narrative: 8.5,
      acting: 8.5,
      theme: 8.5,
      completion: 9.0,
    },
  };

  board.worst[0].movie = {
    id: 'demo-w1',
    source: 'demo',
    title: '星海纪元：终章',
    originalTitle: 'Stellar Epoch: Final Horizon',
    year: '2026',
    director: '示例导演 A（虚构样张）',
    genre: '科幻 / 动作',
    posterUrl: DEMO_POSTERS.epoch,
    review:
      '核心矛盾建立在角色集体降智之上，前四十分钟依赖密集旁白强行补完背景，关键反转毫无伏笔可言。高潮大战的剪辑碎裂到看不清空间站位，配乐全程轰炸掩盖文戏空白；最严重的是成片质感割裂，像多组外包片段仓促拼贴而成的半成品。',
    scores: {
      script: 1.5,
      av: 3.5,
      narrative: 2.0,
      acting: 3.0,
      theme: 2.0,
      completion: 2.0,
    },
  };

  board.worst[1].movie = {
    id: 'demo-w2',
    source: 'demo',
    title: '霓虹特工：极限反转',
    originalTitle: 'Neon Protocol',
    year: '2026',
    director: '示例导演 B（虚构样张）',
    genre: '动作 / 悬疑',
    posterUrl: DEMO_POSTERS.neon,
    review:
      '所谓“极限反转”只是每隔二十分钟推翻前文设定，人物动机随剧情需要反复横跳。霓虹逆光与高饱和调色掩不住场景塑料感，动作戏过度依赖慢镜头和暗部糊弄过去；演员在空洞台词里明显无所适从，唯一亮点是片尾曲选得尚可。',
    scores: {
      script: 2.5,
      av: 4.0,
      narrative: 2.5,
      acting: 3.0,
      theme: 2.5,
      completion: 3.5,
    },
  };

  return {
    schemaVersion: 1,
    activeYear: year,
    activeMode: 'best',
    theme: 'light',
    scoring: {
      scoreStep: DEFAULT_SCORE_STEP,
      dimensions: cloneDefaultDimensions(),
    },
    boards: {
      [year]: board,
    },
  };
}

/**
 * Stage 1 本地演示检索目录（Stage 2 由 Codex 替换为真实 TMDB API 在线搜索）。
 */
export const DEMO_CATALOG: MovieSearchResult[] = [
  {
    source: 'demo',
    externalId: 'demo-dk',
    title: '黑暗骑士',
    originalTitle: 'The Dark Knight',
    year: '2008',
    director: '克里斯托弗·诺兰',
    genre: '犯罪 / 动作 / 惊悚',
    posterUrl: DEMO_POSTERS.knight,
  },
  {
    source: 'demo',
    externalId: 'demo-hm',
    title: '挽救计划',
    originalTitle: 'Project Hail Mary',
    year: '2026',
    director: '菲尔·罗德 / 克里斯托弗·米勒',
    genre: '科幻 / 冒险',
    posterUrl: DEMO_POSTERS.hailmary,
  },
  {
    source: 'demo',
    externalId: 'demo-dune',
    title: '沙丘 2',
    originalTitle: 'Dune: Part Two',
    year: '2024',
    director: '丹尼斯·维伦纽瓦',
    genre: '科幻 / 剧情 / 冒险',
    posterUrl: DEMO_POSTERS.dune,
  },
  {
    source: 'demo',
    externalId: 'demo-pl',
    title: '过往人生',
    originalTitle: 'Past Lives',
    year: '2023',
    director: '席琳·宋',
    genre: '剧情 / 爱情',
    posterUrl: DEMO_POSTERS.pastlives,
  },
  {
    source: 'demo',
    externalId: 'demo-epoch',
    title: '星海纪元：终章',
    originalTitle: 'Stellar Epoch: Final Horizon',
    year: '2026',
    director: '示例导演 A（虚构样张）',
    genre: '科幻 / 动作',
    posterUrl: DEMO_POSTERS.epoch,
  },
  {
    source: 'demo',
    externalId: 'demo-neon',
    title: '霓虹特工：极限反转',
    originalTitle: 'Neon Protocol',
    year: '2026',
    director: '示例导演 B（虚构样张）',
    genre: '动作 / 悬疑',
    posterUrl: DEMO_POSTERS.neon,
  },
];
