import {
  Alert,
  Card,
  Descriptions,
  Flex,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import {
  EmptyState,
  PageHeader,
  PageSkeleton,
} from '../../../shared/design-system';
import { errorMessage } from '../../../shared/forms/applyFieldErrors';
import type { GraphNode } from '../api/publication';
import { CourseGraphCanvas } from '../components/CourseGraphCanvas';
import { PdfExportButton } from '../components/PdfExportButton';
import {
  dependencyChain,
  layoutCourseGraph,
  RELATION_LABELS,
} from '../graph/courseGraphLayout';
import { useCourseGraph } from '../hooks/usePublication';

const nodeLabel = (node: GraphNode) =>
  `${node.courseCode} — ${node.courseName}${node.external ? ' (ngoài khung)' : ''}`;

function courseTags(
  ids: Set<string>,
  byId: Map<string, GraphNode>,
  color: string,
) {
  const nodes = [...ids]
    .map((id) => byId.get(id)!)
    .sort(
      (a, b) =>
        (a.semester ?? 0) - (b.semester ?? 0) ||
        a.courseCode.localeCompare(b.courseCode),
    );
  return nodes.length ? (
    <Space size={[4, 4]} wrap>
      {nodes.map((node) => (
        <Tag key={node.id} color={color}>
          {node.semester ? `HK${node.semester} · ` : ''}
          {node.courseCode} {node.courseName}
        </Tag>
      ))}
    </Space>
  ) : (
    <Typography.Text type="secondary">Không có</Typography.Text>
  );
}

// MH-20 — US-110: the frame by semester with its requisite edges; choosing a course lights up what it needs
// and what needs it. The list under the picture carries the same facts for keyboard and screen-reader use.
export default function CourseGraphPage() {
  const { programId = '', versionId = '' } = useParams();
  const graph = useCourseGraph(programId, versionId);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [canvasUnavailable, setCanvasUnavailable] = useState(false);
  const handleUnavailable = useCallback(() => setCanvasUnavailable(true), []);
  const layout = useMemo(
    () => (graph.data ? layoutCourseGraph(graph.data) : null),
    [graph.data],
  );
  const activeNode = hovered ?? selected;
  const graphChain = useMemo(
    () =>
      graph.data && activeNode
        ? dependencyChain(graph.data.edges, activeNode)
        : null,
    [graph.data, activeNode],
  );
  const chain = useMemo(
    () =>
      graph.data && selected
        ? dependencyChain(graph.data.edges, selected)
        : null,
    [graph.data, selected],
  );
  const byId = useMemo(
    () => new Map((graph.data?.nodes ?? []).map((node) => [node.id, node])),
    [graph.data],
  );

  if (graph.isPending) return <PageSkeleton />;
  if (!graph.data || !layout)
    return (
      <Alert
        type="error"
        showIcon
        title={errorMessage(graph.error, 'Không đọc được cây chương trình đào tạo.')}
      />
    );
  const external = graph.data.nodes.filter((node) => node.external).length;

  return (
    <Flex vertical gap="middle">
      <PageHeader
        compact
        title="Cây chương trình đào tạo"
        actions={
          <PdfExportButton programId={programId} versionId={versionId} />
        }
      />
      {external ? (
        <Alert
          type="warning"
          showIcon
          title={`${external} học phần điều kiện nằm ngoài khung chương trình`}
          description="Chúng được vẽ ở cột “Ngoài khung” để không mất quan hệ phụ thuộc."
        />
      ) : null}
      <Card size="small">
        <Flex vertical gap="small">
          <Space size="middle" wrap>
            <Tag color="red">──▶ Tiên quyết (bắt buộc thi đạt)</Tag>
            <Tag color="blue">──▶ Học trước</Tag>
            <Tag color="gold">- - - Song hành</Tag>
            <Tag color="green">Cần học trước (đang chọn)</Tag>
            <Tag color="orange">Phụ thuộc vào học phần đã chọn</Tag>
          </Space>
          {graph.data.nodes.length ? (
            canvasUnavailable ? (
              <Alert
                type="info"
                showIcon
                title="Không thể vẽ sơ đồ trên trình duyệt hiện tại."
                description="Bạn vẫn có thể chọn học phần ở mục Phụ thuộc bên dưới hoặc xuất PDF để xem đầy đủ."
              />
            ) : (
              <CourseGraphCanvas
                nodes={layout.nodes}
                edges={graph.data.edges}
                columns={layout.columns}
                width={layout.width}
                height={layout.height}
                selected={selected}
                highlighted={activeNode}
                chain={graphChain}
                onSelect={setSelected}
                onHover={setHovered}
                onUnavailable={handleUnavailable}
              />
            )
          ) : (
            <EmptyState description="Khung chương trình chưa có học phần" />
          )}
        </Flex>
      </Card>
      <Card size="small" title="Phụ thuộc của một học phần">
        <Flex vertical gap="middle">
          <Select
            aria-label="Chọn học phần"
            showSearch
            allowClear
            optionFilterProp="label"
            placeholder="Chọn học phần (hoặc bấm vào cây chương trình)"
            style={{ maxWidth: 480 }}
            value={selected ?? undefined}
            onChange={(next: string | undefined) => setSelected(next ?? null)}
            options={graph.data.nodes.map((node) => ({
              value: node.id,
              label: nodeLabel(node),
            }))}
          />
          {selected && chain ? (
            <Descriptions
              column={1}
              size="small"
              bordered
              items={[
                {
                  key: 'ancestors',
                  label: 'Cần học trước',
                  children: courseTags(chain.ancestors, byId, 'green'),
                },
                {
                  key: 'descendants',
                  label: 'Phụ thuộc vào học phần này',
                  children: courseTags(chain.descendants, byId, 'orange'),
                },
                {
                  key: 'corequisites',
                  label: 'Song hành',
                  children: courseTags(chain.corequisites, byId, 'blue'),
                },
              ]}
            />
          ) : null}
          <Typography.Text type="secondary">
            {graph.data.edges.length} quan hệ:{' '}
            {(['PRIOR', 'PREREQUISITE', 'COREQUISITE'] as const)
              .map(
                (type) =>
                  `${RELATION_LABELS[type]} ${graph.data.edges.filter((edge) => edge.relationType === type).length}`,
              )
              .join(' · ')}
          </Typography.Text>
        </Flex>
      </Card>
    </Flex>
  );
}
