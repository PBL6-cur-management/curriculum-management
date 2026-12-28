import {
  AimOutlined,
  ApartmentOutlined,
  BranchesOutlined,
  EyeOutlined,
  FileTextOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  TableOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMemo, useState } from 'react';
import { Link, generatePath } from 'react-router';
import { ROUTES } from '../../../routes';
import { withQuery } from '../../../shared/api/client';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { useCan } from '../../../shared/auth/useCan';
import { RowActionMenu } from '../../../shared/design-system';
import { TRACK_LABEL_LOWER } from '../../../shared/curriculum/trackLabels';
import { useSeesMatrices } from '../../../shared/outcomes/useSeesMatrices';
import { ProgramStatusTag } from '../../programs/components/ProgramStatusTag';
import type {
  MajorOverview,
  MajorOverviewCohortBreakdown,
  MajorOverviewCourse,
  MajorOverviewProgram,
  MajorOverviewSubjectGroup,
} from '../api/majors';
import {
  MAJOR_COURSE_TYPE_LABELS,
  MAJOR_PROGRAM_DEGREE_LABELS,
  SUBJECT_GROUP_STATUS_COLORS,
  SUBJECT_GROUP_STATUS_LABELS,
} from '../constants/majorLabels';

type ProgramFilterStatus = 'ALL' | 'ACTIVE' | 'DRAFT' | 'INACTIVE';

interface MajorDetailTabsProps {
  overview: MajorOverview;
}

const PROGRAM_STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang đào tạo' },
  { value: 'DRAFT', label: 'Đang soạn thảo' },
  { value: 'INACTIVE', label: 'Ngừng sử dụng' },
];

const formatCohortCode = (code: string) =>
  code.toUpperCase().startsWith('K') ? code : `K${code}`;

export function MajorDetailTabs({ overview }: MajorDetailTabsProps) {
  const { major, programs, courses, subjectGroups, cohortBreakdown } = overview;
  const canManageOrgUnits = useCan(PERMISSIONS.orgUnitManage, {
    excludePublicDemo: true,
  });
  const canViewSubjectGroups = useCan(PERMISSIONS.subjectGroupView);
  const canViewOutcomes = useCan(PERMISSIONS.outcomeView);
  const seesMatrices = useSeesMatrices();
  const canViewCourses = useCan(PERMISSIONS.courseView);
  const canViewSyllabi = useCan(PERMISSIONS.syllabusView);

  const [programSearch, setProgramSearch] = useState('');
  const [programStatusFilter, setProgramStatusFilter] =
    useState<ProgramFilterStatus>('ACTIVE');

  const [courseSearch, setCourseSearch] = useState('');
  const [onlyUnpublishedSyllabus, setOnlyUnpublishedSyllabus] = useState(false);

  const filteredPrograms = useMemo(() => {
    const keyword = programSearch.trim().toLowerCase();
    return programs.filter((p) => {
      if (programStatusFilter === 'ACTIVE') {
        if (!(p.status === 'ACTIVE' && p.hasReleasedVersion)) return false;
      } else if (programStatusFilter === 'DRAFT') {
        if (!(p.status === 'ACTIVE' && !p.hasReleasedVersion)) return false;
      } else if (programStatusFilter === 'INACTIVE') {
        if (p.status !== 'INACTIVE') return false;
      }

      if (!keyword) return true;
      return (
        p.programCode.toLowerCase().includes(keyword) ||
        p.programName.toLowerCase().includes(keyword)
      );
    });
  }, [programs, programSearch, programStatusFilter]);

  const filteredCourses = useMemo(() => {
    const keyword = courseSearch.trim().toLowerCase();
    return courses.filter((c) => {
      if (onlyUnpublishedSyllabus && c.hasPublishedSyllabus) return false;
      if (!keyword) return true;
      return (
        c.courseCode.toLowerCase().includes(keyword) ||
        c.courseName.toLowerCase().includes(keyword)
      );
    });
  }, [courses, courseSearch, onlyUnpublishedSyllabus]);

  const buildProgramActionItems = (
    p: MajorOverviewProgram,
  ): MenuProps['items'] => {
    const items: MenuProps['items'] = [
      {
        key: 'overview',
        icon: <EyeOutlined />,
        label: (
          <Link to={generatePath(ROUTES.programDetail, { programId: p.id })}>
            Tổng quan
          </Link>
        ),
      },
    ];
    if (p.latestVersionId) {
      const versionParams = {
        programId: p.id,
        versionId: p.latestVersionId,
      };
      items.push({
        key: 'curriculum',
        icon: <TableOutlined />,
        label: (
          <Link to={generatePath(ROUTES.curriculum, versionParams)}>
            Khung chương trình
          </Link>
        ),
      });
      if (canViewOutcomes) {
        items.push({
          key: 'plos',
          icon: <AimOutlined />,
          label: <Link to={generatePath(ROUTES.plos, versionParams)}>PLO</Link>,
        });
      }
      if (canViewOutcomes && seesMatrices) {
        items.push({
          key: 'coursePloMatrix',
          icon: <ApartmentOutlined />,
          label: (
            <Link to={generatePath(ROUTES.coursePloMatrix, versionParams)}>
              Ma trận học phần–PLO
            </Link>
          ),
        });
      }
      items.push(
        {
          key: 'courseGraph',
          icon: <BranchesOutlined />,
          label: (
            <Link to={generatePath(ROUTES.courseGraph, versionParams)}>
              Cây chương trình đào tạo
            </Link>
          ),
        },
        {
          key: 'health',
          icon: <SafetyCertificateOutlined />,
          label: (
            <Link to={generatePath(ROUTES.programHealth, versionParams)}>
              Rà soát chất lượng CTĐT
            </Link>
          ),
        },
        { type: 'divider' },
      );
    }
    items.push({
      key: 'versions',
      icon: <HistoryOutlined />,
      label: (
        <Link to={generatePath(ROUTES.versionHistory, { programId: p.id })}>
          Lịch sử phiên bản
        </Link>
      ),
    });
    return items;
  };

  const programColumns: ColumnsType<MajorOverviewProgram> = [
    {
      title: 'Mã CTĐT',
      dataIndex: 'programCode',
      key: 'programCode',
      width: 120,
      render: (code: string, row) => (
        <Link to={generatePath(ROUTES.programDetail, { programId: row.id })}>
          <Typography.Text strong>{code}</Typography.Text>
        </Link>
      ),
    },
    {
      title: 'Tên chương trình',
      key: 'programName',
      render: (_, row) => (
        <Flex vertical gap={2}>
          <Link to={generatePath(ROUTES.programDetail, { programId: row.id })}>
            {row.programName}
          </Link>
          {row.trackCount > 0 && (
            <Space size={4}>
              <Tag color="geekblue">
                {row.trackCount} {TRACK_LABEL_LOWER}
              </Tag>
            </Space>
          )}
        </Flex>
      ),
    },
    {
      title: 'Bậc',
      dataIndex: 'degreeLevel',
      key: 'degreeLevel',
      width: 95,
      render: (val: MajorOverviewProgram['degreeLevel']) => (
        <Tag>{MAJOR_PROGRAM_DEGREE_LABELS[val] ?? val}</Tag>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 135,
      render: (_, row) => (
        <ProgramStatusTag
          status={row.status}
          hasReleasedVersion={row.hasReleasedVersion}
        />
      ),
    },
    {
      title: 'Phiên bản mới nhất',
      key: 'latestVersion',
      width: 145,
      render: (_, row) =>
        row.latestVersionNumber ? (
          <Space size={4} wrap>
            <Tag color="blue">v{row.latestVersionNumber}</Tag>
            {row.totalCredits !== null && (
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                {row.totalCredits} TC
              </Typography.Text>
            )}
          </Space>
        ) : (
          <Typography.Text type="secondary">Chưa có</Typography.Text>
        ),
    },
    {
      title: 'PLO / HP',
      key: 'ploCourse',
      width: 105,
      align: 'right',
      render: (_, row) => (
        <Typography.Text>
          {row.ploCount} / {row.courseCount}
        </Typography.Text>
      ),
    },
    {
      title: 'Khóa áp dụng',
      key: 'cohorts',
      width: 150,
      render: (_, row) =>
        row.cohorts.length > 0 ? (
          <Space size={[4, 4]} wrap>
            {row.cohorts.slice(0, 3).map((code) => (
              <Tag key={code} style={{ marginInlineEnd: 0 }}>
                {formatCohortCode(code)}
              </Tag>
            ))}
            {row.cohorts.length > 3 && (
              <Tag style={{ marginInlineEnd: 0 }}>
                +{row.cohorts.length - 3}
              </Tag>
            )}
          </Space>
        ) : (
          <Typography.Text type="secondary">—</Typography.Text>
        ),
    },
    {
      title: 'Giám đốc CTĐT',
      key: 'directors',
      width: 170,
      render: (_, row) =>
        row.directors.length > 0 ? (
          <Flex vertical gap={2}>
            {row.directors.map((d) => (
              <Typography.Text key={d.id}>{d.fullName}</Typography.Text>
            ))}
          </Flex>
        ) : (
          <Typography.Text type="secondary">Chưa gán</Typography.Text>
        ),
    },
    {
      title: 'Thao tác',
      key: 'quickAccess',
      width: 72,
      align: 'center',
      fixed: 'right',
      render: (_, row) => (
        <RowActionMenu
          items={buildProgramActionItems(row)}
          ariaLabel={`Thao tác CTĐT ${row.programCode}`}
        />
      ),
    },
  ];

  const courseColumns: ColumnsType<MajorOverviewCourse> = [
    {
      title: 'Mã HP',
      dataIndex: 'courseCode',
      key: 'courseCode',
      width: 120,
      render: (code: string, row) =>
        canViewCourses ? (
          <Link to={generatePath(ROUTES.courseDetail, { courseId: row.id })}>
            <Typography.Text strong>{code}</Typography.Text>
          </Link>
        ) : (
          <Typography.Text strong>{code}</Typography.Text>
        ),
    },
    {
      title: 'Tên học phần',
      key: 'courseName',
      render: (_, row) =>
        canViewCourses ? (
          <Link to={generatePath(ROUTES.courseDetail, { courseId: row.id })}>
            {row.courseName}
          </Link>
        ) : (
          row.courseName
        ),
    },
    {
      title: 'Số TC',
      dataIndex: 'credits',
      key: 'credits',
      width: 80,
      align: 'right',
    },
    {
      title: 'Loại HP',
      dataIndex: 'courseType',
      key: 'courseType',
      width: 130,
      render: (val: MajorOverviewCourse['courseType']) => (
        <Tag>{MAJOR_COURSE_TYPE_LABELS[val] ?? val}</Tag>
      ),
    },
    {
      title: 'Nhóm chuyên môn',
      key: 'ownerGroup',
      render: (_, row) =>
        row.ownerGroup ? (
          canViewSubjectGroups ? (
            <Link
              to={generatePath(ROUTES.subjectGroupDetail, {
                groupId: row.ownerGroup.id,
              })}
            >
              {row.ownerGroup.groupName}
            </Link>
          ) : (
            row.ownerGroup.groupName
          )
        ) : (
          <Typography.Text type="secondary">Chưa gán</Typography.Text>
        ),
    },
    {
      title: 'Số CTĐT sử dụng',
      dataIndex: 'programCount',
      key: 'programCount',
      width: 135,
      align: 'right',
    },
    {
      title: 'Đề cương',
      dataIndex: 'hasPublishedSyllabus',
      key: 'hasPublishedSyllabus',
      width: 125,
      render: (published: boolean) => (
        <Tag color={published ? 'green' : 'gold'}>
          {published ? 'Đã ban hành' : 'Bản nháp'}
        </Tag>
      ),
    },
    ...(canViewCourses || canViewSyllabi
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 72,
            align: 'center' as const,
            fixed: 'right' as const,
            render: (_: unknown, row: MajorOverviewCourse) => {
              const items: MenuProps['items'] = [];
              if (canViewCourses) {
                items.push({
                  key: 'detail',
                  icon: <EyeOutlined />,
                  label: (
                    <Link
                      to={generatePath(ROUTES.courseDetail, {
                        courseId: row.id,
                      })}
                    >
                      Chi tiết học phần
                    </Link>
                  ),
                });
              }
              if (canViewSyllabi) {
                items.push({
                  key: 'syllabus',
                  icon: <FileTextOutlined />,
                  label: (
                    <Link
                      to={generatePath(ROUTES.syllabus, { courseId: row.id })}
                    >
                      Đề cương
                    </Link>
                  ),
                });
              }
              return (
                <RowActionMenu
                  ariaLabel={`Thao tác học phần ${row.courseCode}`}
                  items={items}
                />
              );
            },
          },
        ]
      : []),
  ];

  const cohortColumns: ColumnsType<MajorOverviewCohortBreakdown> = [
    {
      title: 'Khóa',
      dataIndex: 'cohortCode',
      key: 'cohortCode',
      width: 110,
      render: (code: string) => (
        <Tag color="blue">{formatCohortCode(code)}</Tag>
      ),
    },
    {
      title: 'Chương trình đào tạo',
      key: 'program',
      render: (_, row) => (
        <Flex vertical>
          <Link
            to={generatePath(ROUTES.programDetail, {
              programId: row.programId,
            })}
          >
            <Typography.Text strong>{row.programCode}</Typography.Text> —{' '}
            {row.programName}
          </Link>
        </Flex>
      ),
    },
  ];

  const subjectGroupColumns: ColumnsType<MajorOverviewSubjectGroup> = [
    {
      title: 'Mã nhóm',
      dataIndex: 'groupCode',
      key: 'groupCode',
      width: 140,
      render: (code: string) => <Typography.Text code>{code}</Typography.Text>,
    },
    {
      title: 'Tên nhóm chuyên môn',
      key: 'groupName',
      render: (_, row) =>
        canViewSubjectGroups ? (
          <Link
            to={generatePath(ROUTES.subjectGroupDetail, { groupId: row.id })}
          >
            {row.groupName}
          </Link>
        ) : (
          row.groupName
        ),
    },
    {
      title: 'Giảng viên',
      dataIndex: 'memberCount',
      key: 'memberCount',
      width: 120,
      align: 'right',
    },
    {
      title: 'Học phần phụ trách',
      dataIndex: 'courseCount',
      key: 'courseCount',
      width: 155,
      align: 'right',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (val: MajorOverviewSubjectGroup['status']) => (
        <Tag color={SUBJECT_GROUP_STATUS_COLORS[val]}>
          {SUBJECT_GROUP_STATUS_LABELS[val]}
        </Tag>
      ),
    },
    ...(canViewSubjectGroups
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 72,
            align: 'center' as const,
            fixed: 'right' as const,
            render: (_: unknown, row: MajorOverviewSubjectGroup) => (
              <RowActionMenu
                ariaLabel={`Thao tác nhóm ${row.groupCode}`}
                items={[
                  {
                    key: 'detail',
                    icon: <EyeOutlined />,
                    label: (
                      <Link
                        to={generatePath(ROUTES.subjectGroupDetail, {
                          groupId: row.id,
                        })}
                      >
                        Xem chi tiết
                      </Link>
                    ),
                  },
                ]}
              />
            ),
          },
        ]
      : []),
  ];

  const tabItems = [
    {
      key: 'programs',
      label: `Chương trình đào tạo (${programs.length})`,
      children: (
        <Flex vertical gap="middle">
          <Flex gap="small" wrap align="center">
            <Input.Search
              placeholder="Tìm theo mã hoặc tên CTĐT..."
              allowClear
              style={{ width: 280 }}
              value={programSearch}
              onChange={(e) => setProgramSearch(e.target.value)}
            />
            <Select<ProgramFilterStatus>
              style={{ width: 190 }}
              options={PROGRAM_STATUS_FILTER_OPTIONS}
              value={programStatusFilter}
              onChange={setProgramStatusFilter}
            />
          </Flex>
          <Table<MajorOverviewProgram>
            rowKey="id"
            dataSource={filteredPrograms}
            columns={programColumns}
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có chương trình đào tạo phù hợp."
                />
              ),
            }}
          />
        </Flex>
      ),
    },
    {
      key: 'courses',
      label: `Học phần trong ngành (${courses.length})`,
      children: (
        <Flex vertical gap="middle">
          <Flex gap="small" wrap align="center">
            <Input.Search
              placeholder="Tìm theo mã hoặc tên học phần..."
              allowClear
              style={{ width: 280 }}
              value={courseSearch}
              onChange={(e) => setCourseSearch(e.target.value)}
            />
            <Space size="small">
              <Switch
                id="only-unpublished-syllabus-switch"
                checked={onlyUnpublishedSyllabus}
                onChange={setOnlyUnpublishedSyllabus}
              />
              <Typography.Text>
                Chỉ học phần chưa có đề cương đã ban hành
              </Typography.Text>
            </Space>
          </Flex>
          <Table<MajorOverviewCourse>
            rowKey="id"
            dataSource={filteredCourses}
            columns={courseColumns}
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 15, hideOnSinglePage: true }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có học phần phù hợp trong ngành này."
                />
              ),
            }}
          />
        </Flex>
      ),
    },
    {
      key: 'students',
      label: `Khóa tuyển sinh (${cohortBreakdown.length})`,
      children:
        cohortBreakdown.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Chưa có khóa tuyển sinh áp dụng cho ngành này."
          ></Empty>
        ) : (
          <Table<MajorOverviewCohortBreakdown>
            rowKey={(row) => `${row.programId}-${row.cohortId}`}
            dataSource={cohortBreakdown}
            columns={cohortColumns}
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 15, hideOnSinglePage: true }}
          />
        ),
    },
    {
      key: 'organization',
      label: `Khoa & Nhóm chuyên môn (${subjectGroups.length})`,
      children: (
        <Flex vertical gap="middle">
          <Card size="small" title="Khoa phụ trách">
            {major.faculty ? (
              <Flex justify="space-between" align="center" wrap gap="small">
                <Descriptions size="small" column={2}>
                  <Descriptions.Item label="Mã khoa">
                    <Typography.Text code>
                      {major.faculty.unitCode}
                    </Typography.Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="Tên khoa">
                    <Typography.Text strong>
                      {major.faculty.unitName}
                    </Typography.Text>
                  </Descriptions.Item>
                </Descriptions>
                <Space wrap size="small">
                  <Link
                    to={withQuery(ROUTES.programs, {
                      facultyId: major.faculty.id,
                    })}
                  >
                    <Button size="small">CTĐT thuộc khoa</Button>
                  </Link>
                  {canViewSubjectGroups && (
                    <Link to={ROUTES.subjectGroups}>
                      <Button size="small">Nhóm chuyên môn</Button>
                    </Link>
                  )}
                  {canManageOrgUnits && (
                    <Link to={ROUTES.orgUnits}>
                      <Button size="small">Cơ cấu tổ chức</Button>
                    </Link>
                  )}
                </Space>
              </Flex>
            ) : (
              <Flex justify="space-between" align="center" wrap gap="small">
                <Typography.Text type="secondary">
                  Ngành chưa gắn khoa phụ trách cụ thể (toàn trường).
                </Typography.Text>
                {(canViewSubjectGroups || canManageOrgUnits) && (
                  <Space wrap size="small">
                    {canViewSubjectGroups && (
                      <Link to={ROUTES.subjectGroups}>
                        <Button size="small">Nhóm chuyên môn</Button>
                      </Link>
                    )}
                    {canManageOrgUnits && (
                      <Link to={ROUTES.orgUnits}>
                        <Button size="small">Cơ cấu tổ chức</Button>
                      </Link>
                    )}
                  </Space>
                )}
              </Flex>
            )}
          </Card>
          <Table<MajorOverviewSubjectGroup>
            rowKey="id"
            dataSource={subjectGroups}
            columns={subjectGroupColumns}
            scroll={{ x: 'max-content' }}
            pagination={{ pageSize: 15, hideOnSinglePage: true }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa có nhóm chuyên môn nào phụ trách học phần của ngành này."
                />
              ),
            }}
          />
        </Flex>
      ),
    },
  ];

  return (
    <Card size="small">
      <Tabs defaultActiveKey="programs" items={tabItems} />
    </Card>
  );
}
