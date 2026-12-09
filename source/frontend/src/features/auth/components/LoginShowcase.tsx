import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import styles from './LoginShowcase.module.css';

// Login brand showcase: three interactive scenes of the curriculum management lifecycle.
// Auto-rotates unless paused or prefers-reduced-motion is enabled; users can switch scenes manually via pill tabs.

const SCENE_MS = 4500;

const SEMESTERS = [
  [
    ['3190111', 'Giải tích 1'],
    ['1022863', 'Kỹ thuật lập trình'],
    ['1022940', 'Nhập môn ngành'],
  ],
  [
    ['3190121', 'Giải tích 2'],
    ['1023280', 'Cấu trúc dữ liệu'],
    ['3050011', 'Vật lý 1'],
  ],
  [
    ['1023693', 'Lập trình hướng đối tượng'],
    ['1021263', 'Toán rời rạc'],
    ['3190260', 'Đại số tuyến tính'],
  ],
  [
    ['1023290', 'Cơ sở dữ liệu'],
    ['1020292', 'Mạng máy tính'],
    ['3190141', 'Xác suất thống kê'],
  ],
] as const;

const CHAIN_ROW = [1, 1, 0, 0];
const STEP = 0.55;

const FLOW = [
  { role: 'Giảng viên', step: 'Soạn thảo' },
  { role: 'Điều phối', step: 'Cấp 1' },
  { role: 'Giám đốc CTĐT', step: 'Cấp 2' },
  { role: 'Ban lãnh đạo khoa', step: 'Cấp 3' },
  { role: 'Phòng Đào tạo và Bảo đảm chất lượng', step: 'Cấp 4' },
];
const FLOW_START = 0.25;
const FLOW_STEP = 0.36;

const VERSIONS = [
  { name: 'Phiên bản 2023', cohorts: ['K23'], tag: 'Đã ban hành' },
  { name: 'Phiên bản 2024', cohorts: ['K24'], tag: 'Đã ban hành' },
  { name: 'Phiên bản 2025', cohorts: ['K25', 'K26'], tag: 'Mới nhất' },
];

const delay = (seconds: number) =>
  ({ animationDelay: `${seconds}s` }) as CSSProperties;

function useChainLinks(graph: RefObject<HTMLDivElement | null>) {
  const [links, setLinks] = useState<string[]>([]);
  useLayoutEffect(() => {
    const box = graph.current;
    if (!box) return;
    const measure = () => {
      const origin = box.getBoundingClientRect();
      const cards = [...box.querySelectorAll<HTMLElement>('[data-chain]')]
        .sort((a, b) => Number(a.dataset.chain) - Number(b.dataset.chain))
        .map((card) => card.getBoundingClientRect());
      setLinks(
        cards.slice(1).map((to, index) => {
          const from = cards[index];
          const x1 = from.right - origin.left;
          const y1 = from.top + from.height / 2 - origin.top;
          const x2 = to.left - origin.left;
          const y2 = to.top + to.height / 2 - origin.top;
          const mid = (x1 + x2) / 2;
          return `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
        }),
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [graph]);
  return links;
}

function FrameScene() {
  const graph = useRef<HTMLDivElement>(null);
  const links = useChainLinks(graph);
  return (
    <div ref={graph} className={styles.graph}>
      <svg className={styles.links} aria-hidden="true">
        {links.map((d, index) => (
          <path
            key={index}
            d={d}
            pathLength={1}
            className={styles.link}
            style={delay(0.55 + index * STEP + 0.12)}
          />
        ))}
      </svg>
      {SEMESTERS.map((courses, column) => (
        <div key={column} className={styles.semester}>
          <span className={styles.semesterHead}>HK {column + 1}</span>
          {courses.map(([code, name], row) => {
            const onChain = CHAIN_ROW[column] === row;
            const last = column === SEMESTERS.length - 1;
            const className = onChain
              ? `${styles.course} ${last ? styles.courseTarget : styles.courseLit}`
              : styles.course;
            return (
              <span
                key={code}
                className={className}
                data-chain={onChain ? column : undefined}
                style={
                  {
                    '--enter': `${0.035 * (column * 3 + row)}s`,
                    '--lit': `${0.55 + column * STEP}s`,
                  } as CSSProperties
                }
              >
                <span className={styles.courseCode}>{code}</span>
                <span className={styles.courseName}>{name}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function FlowScene() {
  const flowDuration = (FLOW.length - 1) * FLOW_STEP;
  return (
    <div className={styles.flow}>
      <div className={styles.flowTrack}>
        <span className={styles.flowLine}>
          <span
            className={styles.flowLineFill}
            style={{
              ...delay(FLOW_START),
              animationDuration: `${flowDuration}s`,
            }}
          />
        </span>
        {FLOW.map((node, index) => (
          <div key={node.role} className={styles.flowNode}>
            <span
              className={styles.flowDot}
              style={delay(FLOW_START + index * FLOW_STEP)}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3.5 8.5l3 3 6-7" />
              </svg>
            </span>
            <b>{node.step}</b>
            <span>{node.role}</span>
          </div>
        ))}
      </div>
      <div
        className={styles.flowDone}
        style={delay(FLOW_START + flowDuration + FLOW_STEP)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
        Ban hành phiên bản &amp; áp dụng từ học kỳ tiếp theo
      </div>
    </div>
  );
}

function VersionScene() {
  let order = 0;
  return (
    <div className={styles.versions}>
      {VERSIONS.map((version, index) => (
        <div
          key={version.name}
          className={styles.version}
          style={delay(index * 0.18)}
        >
          <div className={styles.versionHead}>
            <b>{version.name}</b>
            <span>{version.tag}</span>
          </div>
          <div className={styles.versionBody}>
            <span className={styles.versionLine} />
            <span className={styles.versionLine} />
            <span className={styles.versionLineShort} />
          </div>
          <div className={styles.cohorts}>
            {version.cohorts.map((cohort) => (
              <span
                key={cohort}
                className={styles.cohort}
                style={delay(0.8 + order++ * 0.16)}
              >
                Khóa {cohort}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const SCENES = [
  {
    shortLabel: 'Tiên quyết',
    title: 'Chuỗi học phần tiên quyết qua các học kỳ',
    render: FrameScene,
  },
  {
    shortLabel: 'Phê duyệt 4 cấp',
    title: 'Luồng đề xuất & phê duyệt 4 cấp minh bạch',
    render: FlowScene,
  },
  {
    shortLabel: 'Đa phiên bản',
    title: 'Quản lý phiên bản ban hành theo từng khóa tuyển sinh',
    render: VersionScene,
  },
];

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function LoginShowcase() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const still = prefersReducedMotion();

  useEffect(() => {
    if (still || paused) return;
    const timer = window.setTimeout(
      () => setActive((current) => (current + 1) % SCENES.length),
      SCENE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [active, paused, still]);

  return (
    <div
      className={`${styles.showcase} ${paused ? styles.paused : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={styles.glassCard}>
        <div className={styles.glassHeader}>
          <p className={styles.sceneTitle} aria-live="polite">
            {SCENES[active].title}
          </p>
          <span className={styles.sceneCounter}>
            {active + 1} / {SCENES.length}
          </span>
        </div>

        <div className={styles.stage} aria-hidden="true">
          {SCENES.map((scene, index) => (
            <div
              key={scene.shortLabel}
              className={`${styles.scene} ${index === active ? styles.active : ''}`}
            >
              <scene.render />
            </div>
          ))}
        </div>
      </div>

      <div
        className={styles.pills}
        role="tablist"
        aria-label="Tính năng nổi bật"
      >
        {SCENES.map((scene, index) => {
          const isActive = index === active;
          return (
            <button
              key={scene.shortLabel}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={scene.title}
              className={`${styles.pill} ${isActive ? styles.pillActive : ''}`}
              onClick={() => setActive(index)}
              style={{ '--scene-ms': `${SCENE_MS}ms` } as CSSProperties}
            >
              <span className={styles.pillLabel}>{scene.shortLabel}</span>
              <span className={styles.pillProgress} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
